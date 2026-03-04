package com.splitsmart.splitsmart_backend.controller;

import com.splitsmart.splitsmart_backend.entity.Expense;
import com.splitsmart.splitsmart_backend.entity.Group;
import com.splitsmart.splitsmart_backend.entity.RecurringExpense;
import com.splitsmart.splitsmart_backend.entity.User;
import com.splitsmart.splitsmart_backend.exception.ResourceNotFoundException;
import com.splitsmart.splitsmart_backend.repository.*;
import com.splitsmart.splitsmart_backend.util.ApiResponse;
import com.splitsmart.splitsmart_backend.util.SecurityUtil;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/recurring")
@RequiredArgsConstructor
@Tag(name="Recurring Expenses")
@SecurityRequirement(name="bearerAuth")
public class RecurringExpenseController {

    private final RecurringExpenseRepository recurringRepo;
    private final GroupRepository groupRepo;
    private final UserRepository userRepo;

    @GetMapping("/group/{groupId}")
    public ResponseEntity<ApiResponse<List<Map<String,Object>>>> getForGroup(@PathVariable Long groupId) {
        List<Map<String,Object>> list = recurringRepo.findByGroupIdAndIsActiveTrue(groupId)
            .stream().map(this::toMap).collect(Collectors.toList());
        return ResponseEntity.ok(ApiResponse.success("OK", list));
    }

    @GetMapping("/my")
    public ResponseEntity<ApiResponse<List<Map<String,Object>>>> getMy() {
        Long uid = SecurityUtil.getCurrentUserId();
        List<Map<String,Object>> list = recurringRepo.findByPaidByIdAndIsActiveTrue(uid)
            .stream().map(this::toMap).collect(Collectors.toList());
        return ResponseEntity.ok(ApiResponse.success("OK", list));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<Map<String,Object>>> create(@RequestBody CreateRequest req) {
        Long uid = SecurityUtil.getCurrentUserId();
        Group group = groupRepo.findById(req.getGroupId()).orElseThrow(() -> new ResourceNotFoundException("Group not found"));
        User paidBy = userRepo.findById(uid).orElseThrow(() -> new ResourceNotFoundException("User not found"));

        RecurringExpense r = RecurringExpense.builder()
            .group(group).paidBy(paidBy)
            .description(req.getDescription())
            .amount(new BigDecimal(req.getAmount()))
            .category(req.getCategory() != null ? Expense.Category.valueOf(req.getCategory()) : Expense.Category.GENERAL)
            .splitType(req.getSplitType() != null ? Expense.SplitType.valueOf(req.getSplitType()) : Expense.SplitType.EQUAL)
            .frequency(RecurringExpense.Frequency.valueOf(req.getFrequency()))
            .nextDueDate(LocalDate.parse(req.getStartDate()))
            .endDate(req.getEndDate() != null ? LocalDate.parse(req.getEndDate()) : null)
            .isActive(true)
            .build();

        r = recurringRepo.save(r);
        return ResponseEntity.ok(ApiResponse.success("Created", toMap(r)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> deactivate(@PathVariable Long id) {
        RecurringExpense r = recurringRepo.findById(id).orElseThrow(() -> new ResourceNotFoundException("Not found"));
        r.setIsActive(false);
        recurringRepo.save(r);
        return ResponseEntity.ok(ApiResponse.success("Deactivated", null));
    }

    private Map<String,Object> toMap(RecurringExpense r) {
        return Map.of(
            "id",          r.getId(),
            "description", r.getDescription(),
            "amount",      r.getAmount().toPlainString(),
            "category",    r.getCategory().name(),
            "splitType",   r.getSplitType().name(),
            "frequency",   r.getFrequency().name(),
            "nextDueDate", r.getNextDueDate() != null ? r.getNextDueDate().toString() : "",
            "groupName",   r.getGroup().getName(),
            "paidByName",  r.getPaidBy().getName()
        );
    }

    @Data static class CreateRequest {
        private Long groupId; private String description; private String amount;
        private String category; private String splitType; private String frequency;
        private String startDate; private String endDate;
    }
}
